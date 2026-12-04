// 付款方式（原本 ShipmentCreditCard／BookingPay 的信用卡畫面）：示範網站不會真的扣款，也不會把卡號送到伺服器
import { useState } from "react";
import { fmt } from "../utils/format";
import { Field } from "./ui";
import { Icon } from "./Icons";

const METHODS = [["信用卡", "VISA / Master / JCB"], ["ATM 轉帳", "取得虛擬帳號，3 日內繳費"], ["行動支付", "LINE Pay・街口支付"]];

export default function PayForm({ value, onChange, total, name = "" }) {
  // 卡號只留在這個畫面做格式檢查，不會送出（正式網站應改用金流商的付款頁面）
  const [card, setCard] = useState({ no: "4311 9520 1834 2468", exp: "12 / 28", cvc: "", holder: name ? "" : "LIN XIAO YE" });
  const set = (k) => (v) => setCard((c) => ({ ...c, [k]: v }));
  const fmtNo = (v) => v.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
  return (
    <>
      <div className="pm three" role="radiogroup">
        {METHODS.map(([m, d]) => (
          <button type="button" key={m} role="radio" aria-checked={value === m} className={value === m ? "on" : ""} onClick={() => onChange(m)}>
            <span className={"ck rd" + (value === m ? " on" : "")}><i></i></span><span><b>{m}</b><small>{d}</small></span>
          </button>
        ))}
      </div>
      {value === "信用卡" && <>
        <div className="card-vis"><div style={{ display: "flex", justifyContent: "space-between" }}><b style={{ letterSpacing: ".2em", fontWeight: 500 }}>森活營家</b><span style={{ fontSize: 13 }}>VISA</span></div>
          <div className="no">{card.no ? card.no.slice(0, 4) + " •••• •••• " + card.no.replace(/\s/g, "").slice(-4) : "•••• •••• •••• ••••"}</div>
          <div className="rw"><span>{card.holder || "CARD HOLDER"}</span><span>{card.exp}</span></div></div>
        <Field label="信用卡號（示範用測試卡號）" ph="0000 0000 0000 0000" value={card.no} onChange={(v) => set("no")(fmtNo(v))} inputMode="numeric" autoComplete="off" />
        <div className="f2"><Field label="有效期限" ph="MM / YY" value={card.exp} onChange={set("exp")} autoComplete="off" /><Field label="安全碼" ph="CVC" value={card.cvc} onChange={(v) => set("cvc")(v.replace(/\D/g, "").slice(0, 3))} type="password" autoComplete="off" inputMode="numeric" /></div>
        <Field label="持卡人姓名" ph="與卡片相同" value={card.holder} onChange={(v) => set("holder")(v.toUpperCase().slice(0, 30))} autoComplete="off" />
      </>}
      {value === "ATM 轉帳" && <div className="panel" style={{ textAlign: "center" }}><p className="sub">按下付款後會產生專屬虛擬帳號</p><p style={{ fontSize: 22, letterSpacing: ".2em", color: "var(--dg)", marginTop: 8 }}>(822) 9876 •••• ••••</p><p className="sub" style={{ fontSize: 13 }}>繳費期限：訂單成立後 3 天內</p></div>}
      {value === "行動支付" && <div className="panel" style={{ textAlign: "center" }}><p className="sub">按下付款後將跳轉至行動支付頁面完成付款</p></div>}
      <p style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, color: "var(--ink3)", marginTop: 6 }}><Icon n="shield" w={16} />示範網站不會真的扣款，卡號也不會送到伺服器</p>
      <div className="lines" style={{ marginTop: 20, fontSize: 16 }}><div className="tot"><span>應付金額</span><b>{fmt(total)}</b></div></div>
    </>
  );
}
