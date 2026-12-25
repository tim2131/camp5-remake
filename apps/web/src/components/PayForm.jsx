// 付款方式：信用卡改由綠界科技（ECPay）測試環境付款——卡號在綠界頁面輸入，不經過本站，也不會真的扣款
import { fmt } from "../utils/format";
import { Icon } from "./Icons";
import { TestCardNote } from "./TestCard";

// 說明拆成短句：放不下時整句換行，不會從字中間斷開
const METHODS = [["信用卡", ["綠界科技 ECPay", "（測試環境）"]], ["ATM 轉帳", ["示範畫面，", "不產生真帳號"]], ["行動支付", ["示範畫面，", "不會跳轉"]]];

export default function PayForm({ value, onChange, total }) {
  return (
    <>
      <div className="pm three" role="radiogroup">
        {METHODS.map(([m, d]) => (
          <button type="button" key={m} role="radio" aria-checked={value === m} className={value === m ? "on" : ""} onClick={() => onChange(m)}>
            <span className={"ck rd" + (value === m ? " on" : "")}><i></i></span><span><b>{m}</b><small>{d.map((t) => <span key={t}>{t}</span>)}</small></span>
          </button>
        ))}
      </div>
      {value === "信用卡" && <TestCardNote />}
      {value === "ATM 轉帳" && <div className="panel" style={{ textAlign: "center" }}><p className="sub">按下付款後會產生專屬虛擬帳號（示範）</p><p style={{ fontSize: 22, letterSpacing: ".2em", color: "var(--dg)", marginTop: 8 }}>(822) 9876 •••• ••••</p><p className="sub" style={{ fontSize: 13 }}>繳費期限：訂單成立後 3 天內</p></div>}
      {value === "行動支付" && <div className="panel" style={{ textAlign: "center" }}><p className="sub">按下付款後將跳轉至行動支付頁面完成付款（示範）</p></div>}
      <p className="paysafe"><Icon n="shield" w={16} />本站為作品集示範網站，所有付款都不會實際扣款</p>
      <div className="lines" style={{ marginTop: 20, fontSize: 16 }}><div className="tot"><span>應付金額</span><b>{fmt(total)}</b></div></div>
    </>
  );
}
