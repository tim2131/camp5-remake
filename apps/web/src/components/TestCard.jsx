// 綠界測試環境說明＋測試卡號（可一鍵複製）
import { useState } from "react";
import { TEST_CARD } from "../utils/ecpay";

export function TestCardNote() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(TEST_CARD.no.replace(/\D/g, "")); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* 瀏覽器不允許時，使用者可手動輸入 */ }
  };
  return (
    <div className="testpay" role="note">
      <p className="tp-h"><b>綠界 ECPay 測試付款</b><span>不會扣款</span></p>
      <p className="tp-d">按「確認付款」後會前往綠界的測試頁面。請選<b>「信用卡」</b>，再填入下面這張測試卡（不是真的卡）：</p>
      <dl className="tp-card">
        <dt>卡號</dt><dd><span className="mono">{TEST_CARD.no}</span><button type="button" className="tp-copy" onClick={copy}>{copied ? "已複製" : "複製"}</button></dd>
        <dt>有效期限</dt><dd><span className="mono">{TEST_CARD.exp}</span><small>（{TEST_CARD.expNote}）</small></dd>
        <dt>安全碼</dt><dd className="mono">{TEST_CARD.cvc}</dd>
        <dt className="tp-ot">其他欄位</dt><dd className="tp-other">{TEST_CARD.other}</dd>
      </dl>
    </div>
  );
}
