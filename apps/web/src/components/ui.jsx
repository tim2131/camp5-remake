// 共用的小元件：收藏、勾選、開關、數量、分頁標籤、頁碼、星等、逐字標題、表單欄位
import { useEffect, useState } from "react";
import { I, Icon, STAR_ON, STAR_OFF } from "./Icons";
import { pic } from "../utils/format";

const TICK = <svg viewBox="0 0 12 12" width="11" height="11"><path d="M2.2 6.3l2.4 2.4 5-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** 圖片：lazy 載入 */
export const Img = ({ n, alt = "", className, eager }) => <img src={pic(n)} alt={alt} className={className} loading={eager ? undefined : "lazy"} />;

/** 收藏愛心：on 由外部控制；n＝收藏數 */
export function Heart({ on, n, round, onClick, className = "", style }) {
  return (
    <div className={"ix ix-heart " + className} style={style}>
      <button type="button" className={`heart${on ? " on" : ""}${round ? " fav" : ""}`} onClick={onClick} aria-label={on ? "取消收藏" : "收藏"} aria-pressed={!!on}>
        <Icon n="heart" />{n !== undefined && <span>{n}</span>}
      </button>
    </div>
  );
}

export function Chip({ on, onClick, children }) {
  return <div className="ix ix-chip"><button type="button" className={`chip${on ? " on" : ""}`} onClick={onClick} aria-pressed={!!on}><i>{on && TICK}</i>{children}</button></div>;
}

export function Ck({ on, onChange, children }) {
  return <div className="ix ix-ck"><button type="button" className={`ck${on ? " on" : ""}`} onClick={() => onChange(!on)} role="checkbox" aria-checked={!!on}><i>{on && TICK}</i>{children}</button></div>;
}

export function Radio({ on, onClick, children }) {
  return <button type="button" className={`ck rd${on ? " on" : ""}`} onClick={onClick} role="radio" aria-checked={!!on}><i></i>{children}</button>;
}

export function Switch({ on, onChange, label = "切換" }) {
  return <div className="ix ix-sw"><button type="button" className={`switch${on ? " on" : ""}`} onClick={() => onChange(!on)} role="switch" aria-checked={!!on} aria-label={label}></button></div>;
}

export function Qty({ value, min = 1, max = 9, onChange, unit = "" }) {
  const v = Number(value) || 0;
  return (
    <div className="ix ix-qty">
      <span className="qty">
        <button type="button" onClick={() => onChange(Math.max(min, v - 1))} disabled={v <= min} aria-label="減少">−</button>
        <b>{v}{unit}</b>
        <button type="button" onClick={() => onChange(Math.min(max, v + 1))} disabled={v >= max} aria-label="增加">+</button>
      </span>
    </div>
  );
}

/** 分頁標籤：內容用 render(tab) 產生 */
export function Tabs({ tabs, value, onChange, init = 0, hcls = "tabs2", cls = "", bcls = "", children }) {
  const [own, setOwn] = useState(init);
  const cur = value ?? own;
  const set = onChange || setOwn;
  return (
    <div className={"ix ix-tabs " + cls}>
      <div className={hcls} role="tablist">{tabs.map((t, i) => <button type="button" role="tab" aria-selected={cur === i} key={t} className={cur === i ? "on" : ""} onClick={() => set(i)}>{t}</button>)}</div>
      <div className={bcls} key={cur}>{children(cur)}</div>
    </div>
  );
}

/** 頁碼：頁數多時只顯示目前頁附近（1 … 5 6 7 … 43），加上上一頁／下一頁 */
export function Pager({ page, pages, onChange, children }) {
  const nums = [];
  for (let k = 1; k <= pages; k++) if (k === 1 || k === pages || Math.abs(k - page) <= 1 || (page <= 3 && k <= 4) || (page >= pages - 2 && k >= pages - 3)) nums.push(k);
  const items = [];
  nums.forEach((k, i) => { if (i && k - nums[i - 1] > 1) items.push("gap" + k); items.push(k); });
  return (
    <div className="ix ix-pager">
      <div key={page}>{children}</div>
      {pages > 1 && <nav className="pager" aria-label="頁碼">
        {pages > 5 && <button type="button" className="pv" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="上一頁">‹</button>}
        {items.map((k) => (typeof k === "string" ? <span key={k} className="gap" aria-hidden="true">…</span>
          : <button type="button" key={k} className={k === page ? "on" : ""} onClick={() => onChange(k)} aria-label={`第 ${k} 頁`} aria-current={k === page ? "page" : undefined}>{k}</button>))}
        {pages > 5 && <button type="button" className="pv" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="下一頁">›</button>}
      </nav>}
    </div>
  );
}

/** 星等顯示 */
export function Stars({ n = 0, cnt, noNum }) {
  const v = Number(n) || 0;
  return (
    <span className="stars">
      {!noNum && <b style={{ fontWeight: 400 }}>{v.toFixed(1)}</b>}
      <i dangerouslySetInnerHTML={{ __html: [1, 2, 3, 4, 5].map((i) => (i <= Math.round(v) ? STAR_ON : STAR_OFF)).join("") }} />
      {cnt !== undefined && <span>({cnt})</span>}
    </span>
  );
}

export function StarsInput({ value, onChange }) {
  return <div className="ix ix-stars"><div className="star-in">{[1, 2, 3, 4, 5].map((i) => <button type="button" key={i} onClick={() => onChange(i)} aria-label={`${i} 顆星`} dangerouslySetInnerHTML={{ __html: i <= value ? STAR_ON : STAR_OFF }} />)}</div></div>;
}

/** 標題逐字出現 */
export function Split({ as: Tag = "h2", className = "", style, children }) {
  const text = String(children ?? "");
  return (
    <Tag className={(className ? className + " " : "") + "split"} data-rv="fade" style={style} aria-label={text}>
      {[...text].map((ch, i) => <span aria-hidden="true" key={i} style={{ transitionDelay: `${i * 0.05}s` }}>{ch === " " ? " " : ch}</span>)}
    </Tag>
  );
}

export const PTitle = ({ t, sub }) => <div className="ptitle"><Split as="h1">{t}</Split>{sub && <p className="sub" style={{ marginTop: 8 }}>{sub}</p>}</div>;

export const Steps = ({ list, on }) => (
  <div className="steps">{list.map((s, i) => <span key={s} style={{ display: "contents" }}>{i > 0 && <span className="ar"></span>}<span className={`st${i === on ? " on" : i < on ? " done" : ""}`}>{s}</span></span>)}</div>
);

/** 表單欄位：受控元件 */
export function Field({ label, value, onChange, type = "text", ph = "", err, children, ...rest }) {
  return (
    <label className={"fld" + (err ? " bad" : "")}>
      <span>{label}</span>
      <input className="inp" type={type} placeholder={ph} value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-invalid={err ? true : undefined} {...rest} />
      {children}
      {err && <small className="ferr">{err}</small>}
    </label>
  );
}

export function Sel({ label, value, onChange, options, err }) {
  return (
    <label className={"fld" + (err ? " bad" : "")}>
      <span>{label}</span>
      <select className="inp" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (typeof o === "object" ? <option key={o.v} value={o.v}>{o.t}</option> : <option key={o} value={o}>{o}</option>))}
      </select>
      {err && <small className="ferr">{err}</small>}
    </label>
  );
}

export function Area({ label, value, onChange, ph = "", err, maxLength = 1000 }) {
  return (
    <label className={"fld" + (err ? " bad" : "")}>
      <span>{label}</span>
      <textarea className="inp" placeholder={ph} value={value ?? ""} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      {err && <small className="ferr">{err}</small>}
    </label>
  );
}

/** 狀態徽章 */
export const StB = ({ s }) => <span className={`st-b ${/已完成|已核發|通過|已取貨/.test(s) ? "done" : /待|今日|審核中/.test(s) ? "wait" : /入住中/.test(s) ? "live" : /取消|退回|下架|停權/.test(s) ? "off" : "ok"}`}>{s}</span>;

/** 載入中 */
/** 載入中；讀取失敗（伺服器錯誤／逾時）或超過 60 秒仍沒有資料時，改顯示「載入失敗」與重新整理按鈕，不會一直轉圈 */
export function Loading({ h = 360 }) {
  const [fail, setFail] = useState(false);
  useEffect(() => {
    const on = () => setFail(true);
    window.addEventListener("api-fail", on);
    const t = setTimeout(on, 60000);
    return () => { window.removeEventListener("api-fail", on); clearTimeout(t); };
  }, []);
  if (fail) return <div className="loading fail" style={{ minHeight: h }} role="alert"><span>資料載入失敗，可能是網路不穩或伺服器忙碌中</span><button type="button" className="lretry" onClick={() => window.location.reload()}>重新整理</button></div>;
  return <div className="loading" style={{ minHeight: h }} aria-busy="true"><span className="spin" aria-hidden="true"></span><span>載入中…</span></div>;
}

export { I };
